export function getOpaqueAtomTypeLabel(label: string): TypeAST.AST["type"] {
  const trimmed = label.trim();
  if (/^[+-]?\d+l$/i.test(trimmed)) return "Long";
  if (/^0x[0-9a-f]+$/i.test(trimmed) || /^[+-]?\d+$/.test(trimmed)) {
    return "Integer";
  }
  if (/^[+-]?(?:\d+\.\d*|\.\d+|\d+)(?:e[+-]?\d+)?$/i.test(trimmed)) {
    return "Double";
  }
  if (trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"')) {
    return "String";
  }
  if (trimmed.startsWith("[") && trimmed.endsWith("]")) return "List";
  if (trimmed === "true" || trimmed === "false") return "Boolean";
  if (trimmed === "null") return "Null";
  return "Operator";
}
