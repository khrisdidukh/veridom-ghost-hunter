import { createRoot } from "react-dom/client";

export function App() {
  return (
    <div>
      <h1>Veridom Ghost Hunter</h1>
      <p>Boilerplate ready.</p>
    </div>
  );
}

const root = document.getElementById("root");
if (root) {
  createRoot(root).render(<App />);
}
