import { Router } from "express";
import { company } from "./company.data.js";
import { gallery, heroImage } from "./gallery.data.js";
import { reviews } from "./reviews.data.js";
import { services } from "./services.data.js";

export function createContentRouter() {
  const router = Router();

  router.get("/", (_request, response) => {
    response.json({ data: { company, services, reviews, gallery, heroImage } });
  });

  return router;
}
