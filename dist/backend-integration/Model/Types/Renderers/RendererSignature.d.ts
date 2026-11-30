import React from "react";
import ModelRenderParams from "../../RenderParams";
import TypeSignature from "../TypeSignature";
/**
 * The name of the person who signs, for the signature fields
 * (ModelDataTypeSignatureRenderer) rendered inside its provider: wrap the
 * field's FormField in `SignatureNameContext.Provider`. It becomes
 * SignaturePad's signerName: the field's button adds it to its accessible
 * name, and the signing dialog shows it in its title. `null` (the default,
 * without a provider) or a blank name means unknown.
 */
export declare const SignatureNameContext: React.Context<string | null>;
/**
 * Renders a signature field (for electronic signing): a label, a SignaturePad
 * tile and the field's message. Wrap FormField with
 * SignatureNameContext.Provider for name context.
 *
 * The editable field fills a parent of definite height, e.g. a cell of a
 * fixed height: the tile takes what the label and the message leave, at least
 * 100px. In a parent without a height the tile is 100px tall. Either way the
 * stored signature is scaled into the tile and never changes its size.
 */
declare class RendererSignature extends TypeSignature {
    render(params: ModelRenderParams<string | null>): React.ReactElement;
}
export default RendererSignature;
