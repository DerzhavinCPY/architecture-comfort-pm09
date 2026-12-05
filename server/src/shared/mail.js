import nodemailer from 'nodemailer';
import { readConfig } from '../config/env.js';
import { httpError } from './error-handler.js';
import { startTestMailbox } from './local-mailbox.js';

let transportPromise;

async function prepareTransport() {
  const config = readConfig().smtp;
  let settings = config;
  let mailbox;
  if (config.mode === 'ethereal') {
    if (config.host && config.host !== 'smtp.ethereal.email') {
      throw httpError(503, 'MAIL_UNAVAILABLE', 'Для режима Ethereal требуется его тестовый SMTP-сервер.');
    }
    settings = { ...config, testMode: true };
  }
  if (config.mode === 'local') {
    try {
      mailbox = await startTestMailbox({ smtpPort: config.localPort, previewPort: config.previewPort, storage: config.storage });
      settings = { ...config, host: '127.0.0.1', port: mailbox.smtpPort, secure: false, user: '', pass: '', testMode: true };
    } catch {
      throw httpError(503, 'MAIL_UNAVAILABLE', 'Локальный тестовый почтовый приёмник недоступен.');
    }
  } else if (config.mode === 'ethereal' && !settings.host) {
    try {
      const account = await nodemailer.createTestAccount();
      settings = { ...config, ...account.smtp, user: account.user, pass: account.pass, testMode: true };
    } catch {
      throw httpError(503, 'MAIL_UNAVAILABLE', 'Почтовый сервис сейчас недоступен. Сохранённый расчёт доступен в текущем сеансе.');
    }
  }
  if (!settings.host) throw httpError(503, 'MAIL_UNAVAILABLE', 'Почтовый транспорт не настроен.');
  if (Boolean(settings.user) !== Boolean(settings.pass)) {
    throw httpError(503, 'MAIL_UNAVAILABLE', 'Почтовый транспорт не настроен.');
  }
  const transport = nodemailer.createTransport({
    host: settings.host,
    port: settings.port,
    secure: settings.secure,
    ...(settings.user ? { auth: { user: settings.user, pass: settings.pass } } : {}),
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });
  return { transport, mailbox, from: settings.from, testMode: settings.testMode || /(^|\.)ethereal\.email$/i.test(settings.host) };
}

export async function sendCalculationEmail(email, message) {
  if (!transportPromise) transportPromise = prepareTransport();
  let channel;
  try {
    channel = await transportPromise;
  } catch (error) {
    transportPromise = undefined;
    throw error;
  }
  try {
    const info = await channel.transport.sendMail({
      from: channel.from,
      to: email,
      subject: message.subject,
      text: message.text,
      ...(message.html ? { html: message.html } : {}),
      disableFileAccess: true,
      disableUrlAccess: true,
    });
    if (!info.accepted?.length || info.rejected?.length) throw new Error('Recipient rejected');
    const localId = channel.mailbox && info.response.match(/[a-f0-9]{64}/)?.[0];
    const previewUrl = localId ? `${channel.mailbox.previewBase}/message/${localId}` : channel.testMode ? nodemailer.getTestMessageUrl(info) : false;
    return { status: 'accepted', testMode: channel.testMode, ...(previewUrl ? { previewUrl } : {}) };
  } catch {
    throw httpError(502, 'EMAIL_FAILED', 'Почтовый сервер не принял письмо. Расчёт сохранён; попробуйте отправить его снова.');
  }
}

export async function closeMail() {
  if (transportPromise) {
    const channel = await transportPromise.catch(() => null);
    channel?.transport.close();
    if (channel?.mailbox) await channel.mailbox.close();
  }
  transportPromise = undefined;
}
