import { useEffect } from "react";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import {
  Bold,
  Code,
  Heading2,
  Heading3,
  Italic,
  List,
  ListOrdered,
  type LucideIcon,
  Quote,
  Strikethrough,
} from "lucide-react";

import { cn } from "@/lib/utils";

type Props = {
  value: string;
  onChange: (html: string) => void;
  minHeight?: string;
};

export function RichNoteEditor({ value, onChange, minHeight = "min-h-32" }: Props) {
  const editor = useEditor({
    extensions: [StarterKit.configure({ link: false })],
    content: value || "",
    editorProps: {
      attributes: {
        class: cn("note-content px-3 py-2 text-sm outline-none", minHeight),
      },
    },
    onUpdate({ editor }) {
      onChange(editor.isEmpty ? "" : editor.getHTML());
    },
  });

  // Keep in sync when the value is replaced from outside (e.g. form reset).
  useEffect(() => {
    if (!editor) return;
    const current = editor.isEmpty ? "" : editor.getHTML();
    if (current !== value) editor.commands.setContent(value || "", { emitUpdate: false });
  }, [value, editor]);

  const active = useEditorState({
    editor,
    selector: ({ editor }) => ({
      bold: editor?.isActive("bold") ?? false,
      italic: editor?.isActive("italic") ?? false,
      strike: editor?.isActive("strike") ?? false,
      h2: editor?.isActive("heading", { level: 2 }) ?? false,
      h3: editor?.isActive("heading", { level: 3 }) ?? false,
      bulletList: editor?.isActive("bulletList") ?? false,
      orderedList: editor?.isActive("orderedList") ?? false,
      blockquote: editor?.isActive("blockquote") ?? false,
      codeBlock: editor?.isActive("codeBlock") ?? false,
    }),
  });

  if (!editor) return null;

  const tools: Array<{ icon: LucideIcon; label: string; on: boolean; run: () => void }> = [
    { icon: Bold, label: "Bold", on: active?.bold ?? false, run: () => editor.chain().focus().toggleBold().run() },
    { icon: Italic, label: "Italic", on: active?.italic ?? false, run: () => editor.chain().focus().toggleItalic().run() },
    { icon: Strikethrough, label: "Strikethrough", on: active?.strike ?? false, run: () => editor.chain().focus().toggleStrike().run() },
    { icon: Heading2, label: "Heading", on: active?.h2 ?? false, run: () => editor.chain().focus().toggleHeading({ level: 2 }).run() },
    { icon: Heading3, label: "Subheading", on: active?.h3 ?? false, run: () => editor.chain().focus().toggleHeading({ level: 3 }).run() },
    { icon: List, label: "Bullet list", on: active?.bulletList ?? false, run: () => editor.chain().focus().toggleBulletList().run() },
    { icon: ListOrdered, label: "Numbered list", on: active?.orderedList ?? false, run: () => editor.chain().focus().toggleOrderedList().run() },
    { icon: Quote, label: "Quote", on: active?.blockquote ?? false, run: () => editor.chain().focus().toggleBlockquote().run() },
    { icon: Code, label: "Code block", on: active?.codeBlock ?? false, run: () => editor.chain().focus().toggleCodeBlock().run() },
  ];

  return (
    <div className="rounded-lg border bg-transparent focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 dark:bg-input/30">
      <div className="flex flex-wrap gap-0.5 border-b p-1">
        {tools.map((tool) => (
          <button
            key={tool.label}
            type="button"
            title={tool.label}
            aria-label={tool.label}
            aria-pressed={tool.on}
            onClick={tool.run}
            className={cn(
              "inline-flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground",
              tool.on && "bg-muted text-foreground",
            )}
          >
            <tool.icon className="size-3.5" />
          </button>
        ))}
      </div>
      <EditorContent editor={editor} />
    </div>
  );
}
