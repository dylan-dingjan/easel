import { toast } from "@/hooks/use-toast";

export const notify = (title: string, description?: string) => { toast({ title, description }); };

/** Runs something and shows a message if it fails. Returns null on error. */
export async function tryOrNotify<T>(work: () => Promise<T>, errorTitle: string): Promise<T | null> {
  try {
    return await work();
  } catch (e) {
    console.error(errorTitle, e);
    toast({ title: errorTitle, description: e instanceof Error ? e.message : "Please try again.", variant: "destructive" });
    return null;
  }
}
