import { cargarEntorno, config } from "./config.js";

cargarEntorno();
const { crearApp } = await import("./app.js");
const app = await crearApp();
await app.listen(config().port);
console.log(`API de MiDeclaración en http://localhost:${config().port}/api`);
