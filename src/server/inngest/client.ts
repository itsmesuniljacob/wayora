import { Inngest } from "inngest";

// Dev mode comes from INNGEST_DEV in .env; no event or signing keys locally.
export const inngest = new Inngest({ id: "wayora" });
