const EMAIL_PATTERN = /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i;

function trimString(value) {
  return typeof value === "string" ? value.trim() : "";
}

export function validateFeedback(input) {
  const name = trimString(input?.name);
  const email = trimString(input?.email);
  const message = trimString(input?.message);
  const fields = {};

  if (!name) {
    fields.name = "Введите имя.";
  }

  if (!email) {
    fields.email = "Введите email.";
  } else if (!EMAIL_PATTERN.test(email)) {
    fields.email = "Введите корректный email.";
  }

  if (!message) {
    fields.message = "Введите сообщение.";
  }

  return {
    value: Object.keys(fields).length === 0 ? { name, email, message } : null,
    fields,
  };
}
