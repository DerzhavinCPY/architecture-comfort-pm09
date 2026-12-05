const EMAIL_PATTERN = /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i;

function trimString(value) {
  return typeof value === "string" ? value.trim() : "";
}

export function validateFeedbackForm(values) {
  const name = trimString(values?.name);
  const email = trimString(values?.email);
  const message = trimString(values?.message);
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

  return fields;
}
