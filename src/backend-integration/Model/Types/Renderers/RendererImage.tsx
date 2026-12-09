import React from "react";
import { FormControl, FormLabel, styled } from "@mui/material";
import ModelRenderParams from "../../RenderParams";
import ImageSelector from "../../../../standalone/FileUpload/Image/ImageSelector";
import ccI18n from "../../../../i18n";
import TypeImage from "../TypeImage";
import { FormHelperTextCC } from "../../../../standalone/UIKit/MuiFieldState";
import ObjectUrlImage from "../../../../standalone/FileUpload/Image/ObjectUrlImage";

/**
 * The slots of the theme name `CcRendererImage`, the parts of an image field
 * where it only shows the picture (ModelDataTypeImageRenderer with a
 * visibility that is not editable): `root`, the read-only view; `box`, the
 * picture's box in the read-only view; `image`, the picture in the read-only
 * view; `cellImage`, the picture in a grid cell
 */
export type RendererImageClassKey = "root" | "box" | "image" | "cellImage";

/**
 * Theme slot `root` of `CcRendererImage`: the read-only view, a full-width
 * MUI FormControl (a flex column) that fills a parent of definite height
 */
const ImageViewRoot = styled(FormControl, {
	name: "CcRendererImage",
	slot: "root",
})({
	height: "100%",
});

/**
 * Theme slot `box` of `CcRendererImage`: the picture's box in the read-only
 * view. It takes what the label leaves of the view, at least 100px, so in a
 * parent without a height it is 100px tall. The picture inside is positioned,
 * so it never sets the box's size
 */
const ImageViewBox = styled("div", {
	name: "CcRendererImage",
	slot: "box",
})({
	position: "relative",
	flex: "1 1 auto",
	minHeight: 100,
});

/**
 * Theme slot `image` of `CcRendererImage`: the picture (or the placeholder) in
 * the read-only view, scaled down to fit its box, keeping its aspect ratio,
 * but never enlarged, in the box's top start corner
 */
const ImageViewImage = styled(ObjectUrlImage, {
	name: "CcRendererImage",
	slot: "image",
})({
	position: "absolute",
	top: 0,
	insetInlineStart: 0,
	maxWidth: "100%",
	maxHeight: "100%",
});

/**
 * Theme slot `cellImage` of `CcRendererImage`: the picture (or the
 * placeholder) in a grid cell, scaled down to fit the cell's content box,
 * keeping its aspect ratio, but never enlarged, at the cell's start
 */
const ImageCellImage = styled(ObjectUrlImage, {
	name: "CcRendererImage",
	slot: "cellImage",
})({
	display: "block",
	maxWidth: "100%",
	maxHeight: "100%",
});

/**
 * Renders an image selector
 * @remarks In a form, a required visibility marks the field's frame (ImageSelector's
 *          `required`): an asterisk after the label, and "Required" as its description.
 *          An error or a warning draws the frame and its label in the message's colour
 *          (ImageSelector's `error` and `warning`), and the message is shown below the
 *          frame.
 *
 *          The read-only view (a visibility that is neither editable nor a grid's)
 *          shows the label and the stored picture, the placeholder, or "No image
 *          present". It is full width and fills a parent of definite height: the
 *          picture's box takes what the label leaves, at least 100px; in a parent
 *          without a height the box is 100px tall. In a grid cell the picture is scaled
 *          into the cell's content box. Either way the picture is scaled down to fit,
 *          keeping its aspect ratio, and never enlarged, so its pixel size never changes
 *          the field's or the row's size. The theme name `CcRendererImage`
 *          (RendererImageClassKey) styles these parts, e.g. a larger box with
 *          `box: { minHeight: 240 }`.
 */
class RendererImage extends TypeImage {
	render(params: ModelRenderParams<string | Blob>): React.ReactElement {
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
		} = params;
		const placeholder = this.getPlaceholder(params.values);

		if (visibility.disabled) return <></>;
		if (visibility.hidden) {
			return (
				<input
					type="hidden"
					name={field}
					value={typeof value === "string" ? value : ""}
					readOnly
					aria-hidden={"true"}
				/>
			);
		}
		if (visibility.editable) {
			if (visibility.grid) throw new Error("Not supported");

			return (
				<>
					<ImageSelector
						name={field}
						value={value || ""}
						placeholder={placeholder}
						label={label}
						dirty={dirty}
						required={visibility.required}
						error={!!errorMsg}
						warning={!!warningMsg}
						readOnly={visibility.readOnly}
						onChange={(name, value) => {
							handleChange(name, value);
						}}
						onBlur={handleBlur}
						alt={label}
						capture={this.params?.capture ?? false}
						uploadLabel={this.params?.uploadLabel}
						convertImagesTo={this.params?.convertImagesTo}
						downscale={this.params?.downscale}
						variant={this.params?.variant}
						postEditCallback={this.params?.postEditCallback}
						disableRotation={this.params?.disableRotation}
					/>
					<FormHelperTextCC error={!!errorMsg} warning={!!warningMsg}>
						{errorMsg || warningMsg}
					</FormHelperTextCC>
				</>
			);
		}

		const notSet = ccI18n.t(
			"backend-integration.model.types.renderers.image.not-set",
		);
		const src = value || placeholder;
		// the placeholder stands for a missing picture, so it says so instead of
		// carrying the label a stored picture has
		const alt = value ? (label ?? "") : notSet;

		if (visibility.grid) {
			return src ? <ImageCellImage src={src} alt={alt} /> : <>{notSet}</>;
		}
		return (
			<ImageViewRoot fullWidth>
				<FormLabel>{label}</FormLabel>
				{src ? (
					<ImageViewBox>
						<ImageViewImage src={src} alt={alt} />
					</ImageViewBox>
				) : (
					notSet
				)}
			</ImageViewRoot>
		);
	}
}

export default RendererImage;
