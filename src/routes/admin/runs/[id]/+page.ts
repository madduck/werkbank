import { redirect } from "@sveltejs/kit";

// The page of the run has the controls for administrators too.
export const load = ({ params }: { params: { id: string } }) =>
  redirect(307, `/runs/${encodeURIComponent(params.id)}`);
