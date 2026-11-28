import { notFound } from "next/navigation";

// DEV EVAL: exists only under `npm run dev` (page.dev.tsx is not a page extension in production builds).
export default async function Page() {
  if (process.env.NODE_ENV === "production") notFound();
  const { EvalRunner } = await import("./EvalRunner");
  return <EvalRunner />;
}
