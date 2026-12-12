import { AuthPage } from "@/components/auth-form";

export default function Page({ searchParams }: PageProps<"/prijava">) {
  return <AuthPage mode="login" searchParams={searchParams} />;
}
