/** Something the filter removed or a slot could not fill. Goes back to the model, in English. */
export interface Problem {
  kind:
    | "answer"
    | "html"
    | "css"
    | "literal-color"
    | "loose-text"
    | "slot"
    | "missing-content"
    | "tokens"
    | "size";
  detail: string;
}
