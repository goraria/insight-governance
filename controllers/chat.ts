import { readRequestBody } from "@/utils/request";
import type { Event } from "@/modules/utils/interface";
import { chatEventSchema } from "@/schemas/chat";
import { recordChatEvent as recordChatEventServices } from "@/services/chat";
export async function actRecordChatEvent(event: Event) {
  return event.json(
    await recordChatEventServices(
      chatEventSchema.parse(await readRequestBody(event.req)),
    ),
    { status: 201 },
  );
}
