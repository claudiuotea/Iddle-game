/** Worker thread of crowd.ts: simulates the players it is sent. */
import { parentPort } from "node:worker_threads";
import { runJob, type WorkerRequest, type WorkerResponse } from "./crowd";

parentPort!.on("message", ({ from, jobs }: WorkerRequest) => {
  parentPort!.postMessage({ from, runs: jobs.map(runJob) } satisfies WorkerResponse);
});
