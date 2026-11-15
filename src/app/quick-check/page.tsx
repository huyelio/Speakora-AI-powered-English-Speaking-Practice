import { redirect } from "next/navigation";
import React from "react";
import { GuestQuickCheck } from "../../components/practice/guest-quick-check";
import { getRequestUser } from "../../lib/supabase/auth-server";
import { getProfile } from "../../modules/profile/repository";
import { listQuickCheckTopics } from "../../modules/practice/quick-check-topics";

export const dynamic = "force-dynamic";

/** Public Quick Check for guests (UC-08). Signed-in learners take it in onboarding instead. */
export default async function QuickCheckPage() {
  const user = await getRequestUser();
  if (user) {
    const profile = await getProfile(user.id);
    redirect(profile?.onboardingCompletedAt ? "/dashboard" : "/onboarding");
  }
  return <GuestQuickCheck topics={await listQuickCheckTopics()} />;
}
