import { generateKeyPairSync } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";

const preview = resolve(process.argv[2] || resolve(tmpdir(), "teacher-pro-preview"));
mkdirSync(preview, { recursive: true, mode: 0o700 });
const credentials = resolve(preview, "local-admin.json");
const project = "demo-teacher-pro";
if (!existsSync(credentials)) {
  const { privateKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048, privateKeyEncoding: { type: "pkcs8", format: "pem" }, publicKeyEncoding: { type: "spki", format: "pem" },
  });
  writeFileSync(credentials, JSON.stringify({ project_id: project, client_email: "local-emulator@example.test", private_key: privateKey }), { mode: 0o600, flag: "wx" });
}
if (JSON.parse(readFileSync(credentials, "utf8")).project_id !== project) throw Error("The preview accepts only locally generated emulator credentials.");
writeFileSync(resolve(preview, "firestore.rules"), readFileSync("firestore.rules"));
writeFileSync(resolve(preview, "firebase.json"), JSON.stringify({
  firestore: { rules: "firestore.rules" },
  emulators: { auth: { host: "127.0.0.1", port: 19299 }, firestore: { host: "127.0.0.1", port: 18280 }, hub: { host: "127.0.0.1", port: 18400 }, logging: { host: "127.0.0.1", port: 18500 }, ui: { enabled: false } },
}, null, 2));
const exported = {
  NEXT_PUBLIC_FIREBASE_API_KEY: "demo-local-key", NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: project + ".firebaseapp.com",
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: project, NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: project + ".appspot.com",
  NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: "123", NEXT_PUBLIC_FIREBASE_APP_ID: "1:123:web:abc",
  NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_PORT: "19299", NEXT_PUBLIC_FIRESTORE_EMULATOR_PORT: "18280",
  FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:19299", FIRESTORE_EMULATOR_HOST: "127.0.0.1:18280",
  FIREBASE_SERVICE_ACCOUNT_PATH: credentials, TEACHER_PRO_TEST_ORIGIN: "http://127.0.0.1:3261",
  LIVEKIT_URL: "ws://127.0.0.1:17880", LIVEKIT_API_KEY: "teacher-pro-local", LIVEKIT_API_SECRET: "fixture-not-valid-at-any-cloud-provider",
  TEACHER_PRO_QA_ACCOUNTS: resolve(preview, "accounts.json"),
  INVITATION_MAIL_WEBHOOK: "", INVITATION_MAIL_TOKEN: "", INVITATION_PUBLIC_ORIGIN: "",
  VAPID_PUBLIC_KEY: "", VAPID_PRIVATE_KEY: "",
};
const quote=(value)=>"'"+value.replaceAll("'","'\"'\"'")+"'";
writeFileSync(resolve(preview,"preview.env"),Object.entries(exported).map(([name,value])=>`export ${name}=${quote(value)}`).join("\n")+"\n",{mode:0o600});
console.log(preview);
