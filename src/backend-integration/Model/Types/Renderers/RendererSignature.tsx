import React from "react";
import { FormHelperText, FormLabel, styled } from "@mui/material";
import ModelRenderParams from "../../RenderParams";
import ccI18n from "../../../../i18n";
import TypeSignature from "../TypeSignature";
import {
	FormControlCC,
	labelWithDirtyText,
} from "../../../../standalone/UIKit/MuiFieldState";
import SignaturePad from "../../../../non-standalone/SignaturePad/SignaturePad";

/**
 * The name of the person who signs, for the signature fields
 * (ModelDataTypeSignatureRenderer) rendered inside its provider: wrap the
 * field's FormField in `SignatureNameContext.Provider`. It becomes
 * SignaturePad's signerName: the field's button adds it to its accessible
 * name, and the signing dialog shows it in its title. `null` (the default,
 * without a provider) or a blank name means unknown.
 */
export const SignatureNameContext = React.createContext<string | null>(null);

// fills a parent of definite height. MUI's FormControl is a flex column: the
// tile, 100% tall, shrinks to what the label and the message leave of it, down
// to its min-height
const SignatureFormControl = styled(FormControlCC)({
	height: "100%",
});

// the box of a stored signature in a grid cell: the cell's content box. The
// image inside is positioned, so it never sets the box's size
const SignatureBox = styled("div")({
	position: "relative",
	height: "100%",
});

// the box in the read-only view: as the editable field's tile, 100% tall, it
// shrinks to what the label leaves of the field, down to the tile's 100px
const SignatureViewBox = styled(SignatureBox)({
	flex: "1 1 auto",
	minHeight: 100,
});

// the stored PNG's pixel size depends on the signing device (see SignPad's
// preview): scaled down to fit its box, keeping its aspect ratio, but never
// enlarged, in the box's top start corner, where a value starts
const SignatureImage = styled("img")({
	position: "absolute",
	top: 0,
	insetInlineStart: 0,
	maxWidth: "100%",
	maxHeight: "100%",
});

/**
 * Renders a signature field (for electronic signing): a label, a SignaturePad
 * tile and the field's message. Wrap FormField with
 * SignatureNameContext.Provider for name context.
 *
 * The editable field fills a parent of definite height, e.g. a cell of a
 * fixed height: the tile takes what the label and the message leave, at least
 * 100px. In a parent without a height the tile is 100px tall. Either way the
 * stored signature is scaled into the tile and never changes its size.
 *
 * The read-only view (a visibility that is not editable) shows the label and
 * the stored signature, or "Not set" while unsigned. It takes the place of the
 * editable field: it fills a parent of definite height, and the signature's
 * box takes what the label leaves, at least 100px; in a parent without a
 * height the box is 100px tall. In a grid cell the box is the cell. The
 * signature is scaled down to fit its box, keeping its aspect ratio, and never
 * enlarged, so its pixel size (which depends on the signing device) never
 * changes the field's or the row's size.
 */
class RendererSignature extends TypeSignature {
	render(params: ModelRenderParams<string | null>): React.ReactElement {
		const {
			visibility,
			field,
			value,
			label,
			handleChange,
			handleBlur,
			errorMsg,
			warningMsg,
			dirty,
			id,
			messageId,
			describedBy,
		} = params;

		if (visibility.disabled) return <></>;
		if (visibility.hidden) {
			return (
				<input
					type="hidden"
					name={field}
					value={value ?? ""}
					readOnly
					aria-hidden={"true"}
				/>
			);
		}
		if (visibility.editable) {
			if (visibility.grid) throw new Error("Not supported");

			// the tile's button is named by the label, so it points at it by id. The
			// field is one control, not a group: a plain label, as in MUI's radio
			// group, rather than a legend, which names only the fieldset it opens
			const labelId = id && `${id}-label`;
			return (
				<SignatureFormControl
					required={visibility.required}
					fullWidth
					error={!!errorMsg}
					warning={!!warningMsg}
					dirty={dirty}
					onBlur={handleBlur}
					data-name={field}
				>
					<FormLabel id={labelId}>{labelWithDirtyText(label, dirty)}</FormLabel>
					<SignatureNameContext.Consumer>
						{(signerName) => (
							<SignaturePad
								id={id}
								name={field}
								signature={value}
								setSignature={(newValue) => handleChange(field, newValue)}
								disabled={visibility.readOnly}
								signerName={signerName}
								aria-labelledby={labelId}
								aria-describedby={describedBy}
								aria-invalid={!!errorMsg}
								required={visibility.required}
							/>
						)}
					</SignatureNameContext.Consumer>
					<FormHelperText id={messageId}>
						{errorMsg || warningMsg}
					</FormHelperText>
				</SignatureFormControl>
			);
		}

		const notSet = ccI18n.t(
			"backend-integration.model.types.renderers.signature.not-set",
		);
		const image = value && <SignatureImage src={value} alt={label} />;

		if (visibility.grid) {
			return image ? <SignatureBox>{image}</SignatureBox> : <>{notSet}</>;
		}
		return (
			<SignatureFormControl fullWidth>
				<FormLabel>{label}</FormLabel>
				{image ? <SignatureViewBox>{image}</SignatureViewBox> : notSet}
			</SignatureFormControl>
		);
	}
}

export default RendererSignature;
