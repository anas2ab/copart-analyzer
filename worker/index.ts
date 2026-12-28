import { type Env, review } from "./review";
import { forget } from "./usage";

export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname !== "/api/review") return new Response(null, { status: 404 });
    try {
      return await review(request, env);
    } catch (error) {
      console.error("review crashed", error instanceof Error ? error.name : "unknown");
      return Response.json({ status: "error" }, { status: 500 });
    }
  },
  async scheduled(controller, env) {
    await forget(env.DB, controller.scheduledTime);
  },
} satisfies ExportedHandler<Env>;
