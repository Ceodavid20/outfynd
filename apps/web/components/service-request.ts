"use client";
import type { ServiceCommand } from "../../../packages/domain/src/services/commands";
export async function serviceRequest<T>(command: ServiceCommand): Promise<T> {
  const response = await fetch("/api/services", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(command),
  });
  const data = await response.json();
  if (!response.ok)
    throw new Error(
      typeof data.error === "string"
        ? data.error
        : "The provider request could not complete.",
    );
  return data as T;
}
