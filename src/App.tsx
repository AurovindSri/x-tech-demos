import { Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { HomePage } from "./pages/HomePage";
import { TopicPage } from "./pages/TopicPage";

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/topics/:slug" element={<TopicPage />} />
        <Route path="*" element={<HomePage />} />
      </Route>
    </Routes>
  );
}
