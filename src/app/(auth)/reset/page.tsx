import { redirect } from "next/navigation";

export default function ResetRedirectPage() {
  redirect("/forgot-password");
}
