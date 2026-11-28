/** Where an answer actually came from. Reported from the runtime result, never from user preference or model output. */
export type Origin = "on_device" | "in_cloud" | "sample";
