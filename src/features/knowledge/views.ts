import { FolderOpen } from "lucide-react";
import { lazy } from "react";
import { defineViews } from "@/shell/viewRegistry";
import { MODULES } from "@/shell/modules";
import { lk } from "@/lib/languages";

// Enso.KnowledgeManagement.UI.UIModule.GetViews (loaded into the menu).
defineViews([
  {
    key: "documents",
    module: MODULES.KNOWLEDGE_MANAGEMENT,
    index: 0,
    displayName: lk("Knowledge_Documents"),
    header: lk("Knowledge_Documents"),
    icon: "/lift/icons/documents.png",
    inMenu: true,
    navIcon: FolderOpen,
    component: lazy(() => import("./DocumentsView")),
  },
]);
