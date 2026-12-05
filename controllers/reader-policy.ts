import { readRequestBody } from "@/utils/request";
import type { Event } from "@/modules/utils/interface";
import { readerPolicySchema } from "@/schemas/reader-policy";
import { rawReadReaderPolicy as readReaderPolicyServices } from "@/services/reader-policy";
export async function actReadReaderPolicy(e: Event) {
  return e.json(
    await readReaderPolicyServices(
      readerPolicySchema.parse(await readRequestBody(e.req)),
    ),
  );
}
