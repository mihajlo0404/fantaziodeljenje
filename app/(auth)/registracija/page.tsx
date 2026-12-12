import { AuthPage } from "@/components/auth-form";

export default function Page({ searchParams }: PageProps<"/registracija">) {
  return <AuthPage mode="register" searchParams={searchParams} />;
}
