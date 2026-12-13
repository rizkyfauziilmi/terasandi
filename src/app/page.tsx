import { LogoutButton } from "./_components/logout-button";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
      <h1 className="text-2xl font-semibold">Welcome to Terasandi</h1>
      <p className="text-muted-foreground">You are signed in.</p>
      <LogoutButton />
    </main>
  );
}
