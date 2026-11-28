import React from "react";
import { FormControl, FormLabel } from "@mui/material";
import ModelRenderParams from "../../RenderParams";
import ImageSelector from "../../../../standalone/FileUpload/Image/ImageSelector";
import ccI18n from "../../../../i18n";
import TypeImage from "../TypeImage";
import { FormHelperTextCC } from "../../../../standalone/UIKit/MuiFieldState";
import ObjectUrlImage from "../../../../standalone/FileUpload/Image/ObjectUrlImage";

/**
 * Renders an image selector
 * @remarks In a form, a required visibility marks the field's frame (ImageSelector's
 *          `required`): an asterisk after the label, and "Required" as its description.
 *          An error or a warning draws the frame and its label in the message's colour
 *          (ImageSelector's `error` and `warning`), and the message is shown below the
 *          frame.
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
		const content =
			value || placeholder ? (
				<ObjectUrlImage
					src={value || (placeholder ?? "")}
					// the placeholder stands for a missing picture, so it says so instead
					// of carrying the label a stored picture has
					alt={value ? (label ?? "") : notSet}
					style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }}
				/>
			) : (
				<>{notSet}</>
			);

		return visibility.grid ? (
			content
		) : (
			<FormControl>
				<FormLabel>{label}</FormLabel>
				{content}
			</FormControl>
		);
	}
}

export default RendererImage;
