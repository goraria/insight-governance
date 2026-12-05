import type { Binding } from "@/modules/utils/interface";
import type { MiddlewareHandler } from "hono";
import { verifyMachineRequest } from "@/lib/auth/machine";
import { serviceAuthFailure } from "@/lib/auth/verification";
export function requireReaderPolicy(): MiddlewareHandler<Binding> {
  return async (e, next) => {
    try {
      await verifyMachineRequest(e.req.raw, "reader:insight:policy");
    } catch (error) {
      return serviceAuthFailure(error, e.req.raw);
    }
    return next();
  };
}
