import "./style.css";
import "@xyflow/react/dist/style.css";
export const metadata = { title: "PreSim · Process workspace" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
