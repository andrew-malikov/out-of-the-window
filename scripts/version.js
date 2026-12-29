// Use commit time so reruns produce the same version.
const timestamp = Number(process.argv[2]);
if (!Number.isSafeInteger(timestamp)) {
  throw new Error("Expected a commit timestamp in seconds");
}

const date = new Date(timestamp * 1000);
const year = date.getUTCFullYear();
const month = date.getUTCMonth() + 1;
const patch = timestamp - Date.UTC(year, month - 1, 1) / 1000;

console.log(`${year}.${month}.${patch}`);
