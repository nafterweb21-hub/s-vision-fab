import { getFileCategoriesWithCounts } from "@/lib/file-categories";
import FileCategoryList from "./components/FileCategoryList";

export const dynamic = "force-dynamic";

export default async function FileCategoryProfilePage() {
  return <FileCategoryList rows={await getFileCategoriesWithCounts()} />;
}
