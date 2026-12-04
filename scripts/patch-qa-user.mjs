import { readFileSync } from "fs";
import { initializeApp, cert, getApps } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

const key = JSON.parse(
 readFileSync("./secrets/firebase-adminsdk-key.json", "utf8"),
);
if (!getApps().length) {
 initializeApp({ credential: cert(key), projectId: "gdp-event-tcbkeb" });
}
const auth = getAuth();
const db = getFirestore();
const email = "iman.classmate.dev@gmail.com";
const user = await auth.getUserByEmail(email);
await auth.updateUser(user.uid, {
 emailVerified: true,
 displayName: "QT QA Tester",
 password: "ClassMateTest123!",
});
await db
 .collection("users")
 .doc(user.uid)
 .set(
 {
 email,
 emailVerified: true,
 onboardingComplete: true,
 displayName: "QT QA Tester",
 credits: 1000,
 profile: {
 nickname: "QT",
 name: "QT QA Tester",
 onboardingCompleted: true,
 program: "BS Accounting",
 stage: "university",
 grade: "Year 2",
 hardSubjects: [
 "Financial Accounting",
 "Cost Accounting",
 "Business Math",
 ],
 interests: [],
 preferredLanguage: "en",
 language: "en",
 learningStyles: ["examples"],
 },
 updatedAt: new Date().toISOString(),
 },
 { merge: true },
 );
console.log("OK", user.uid);
