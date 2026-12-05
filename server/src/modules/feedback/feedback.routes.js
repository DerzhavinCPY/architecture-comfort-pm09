import { Router } from "express";
import { validateFeedback } from "./feedback.validation.js";

function databaseUnavailable(response) {
  return response.status(503).json({
    error: {
      code: "DATABASE_UNAVAILABLE",
      message: "Не удалось сохранить сообщение. Попробуйте позже.",
    },
  });
}

export function createFeedbackRouter(db) {
  const router = Router();

  router.post("/", async (request, response) => {
    const { value, fields } = validateFeedback(request.body);

    if (value === null) {
      return response.status(400).json({
        error: {
          code: "VALIDATION_ERROR",
          message: "Проверьте поля формы.",
          fields,
        },
      });
    }

    if (db === null) {
      return databaseUnavailable(response);
    }

    let result;
    try {
      result = await db.collection("feedback").insertOne({
        ...value,
        createdAt: new Date(),
      });
    } catch {
      return databaseUnavailable(response);
    }

    if (!result.acknowledged || result.insertedId == null) {
      return databaseUnavailable(response);
    }

    return response.status(201).json({
      data: { id: result.insertedId.toString(), status: "saved" },
    });
  });

  return router;
}
