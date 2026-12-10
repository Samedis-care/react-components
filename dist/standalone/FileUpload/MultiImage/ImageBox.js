import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import React, { useCallback, useEffect, useRef, useState, } from "react";
import useDropZone from "../../../utils/useDropZone";
import { ButtonBase, Dialog, DialogContent, IconButton, iconButtonClasses, styled, Tooltip, useThemeProps, } from "@mui/material";
import { ArrowBack as PrevIcon, ArrowForward as NextIcon, Close as CloseIcon, FitScreenOutlined as ResetZoomIcon, RotateLeft as RotateLeftIcon, RotateRight as RotateRightIcon, ZoomIn as ZoomInIcon, ZoomOut as ZoomOutIcon, } from "@mui/icons-material";
import combineClassNames from "../../../utils/combineClassNames";
import useCCTranslations from "../../../utils/useCCTranslations";
import { useDebounce } from "../../../utils/useDebounce";
import ImageDots from "./ImageDots";
import useImageZoomPan from "../../../utils/useImageZoomPan";
import useObjectUrl from "../../../utils/useObjectUrl";
import focusRing from "../../../utils/internal/focusRing";
import useFileActionButtonFocus from "../Generic/useFileActionButtonFocus";
const swipeWidth = 30;
const Root = styled("div", { name: "CcImageBox", slot: "root" })(({ theme, ownerState: { background, dragging, clickable } }) => ({
    borderRadius: theme.shape.borderRadius,
    position: "relative",
    height: "100%",
    // Previous and Next over the image show while the box is hovered or holds the focus, and
    // always where nothing can hover. opacity, not visibility: hidden by opacity they stay in
    // the tab order and the accessibility tree, and focusing one shows it.
    [`& > .${iconButtonClasses.root}`]: {
        opacity: 0,
        transition: "opacity 300ms",
    },
    [`&:hover > .${iconButtonClasses.root}`]: {
        opacity: 1,
    },
    // at once: a button the keyboard focus moves to is visible from the start
    [`&:focus-within > .${iconButtonClasses.root}`]: {
        opacity: 1,
        transition: "none",
    },
    "@media (hover: none)": {
        [`& > .${iconButtonClasses.root}`]: {
            opacity: 1,
        },
    },
    ...(background && {
        backgroundColor: theme.palette.secondary.light,
    }),
    ...(dragging && {
        border: `1px solid ${theme.palette.primary.main}`,
    }),
    ...(clickable && {
        cursor: "pointer",
    }),
}));
const RemoveButton = styled(IconButton, {
    name: "CcImageBox",
    slot: "removeBtn",
})(({ theme }) => ({
    padding: theme.spacing(1),
    position: "absolute",
    top: 0,
    right: 0,
}));
const PrevButton = styled(IconButton, { name: "CcImageBox", slot: "prevBtn" })({
    position: "absolute",
    top: "50%",
    left: 0,
    transform: "translateY(-50%)",
});
const NextButton = styled(IconButton, { name: "CcImageBox", slot: "nextBtn" })({
    position: "absolute",
    top: "50%",
    right: 0,
    transform: "translateY(-50%)",
});
/**
 * State classes of the open button: there is a previous (swipeLeft) or a next (swipeRight)
 * image, so the swipe pane needs room on that side
 */
const openButtonClasses = {
    swipeLeft: "CcImageBox-swipeLeft",
    swipeRight: "CcImageBox-swipeRight",
};
const OpenButton = styled(ButtonBase, {
    name: "CcImageBox",
    slot: "openButton",
})(({ theme }) => ({
    // in the swipe pane in place of the image, laid out as the image was: the image fills
    // the button, and the swipe room is the button's margin
    display: "inline-block",
    verticalAlign: "baseline",
    width: "100%",
    height: "100%",
    borderRadius: theme.shape.borderRadius,
    [`&.${openButtonClasses.swipeLeft}`]: {
        marginLeft: swipeWidth,
    },
    [`&.${openButtonClasses.swipeLeft}, &.${openButtonClasses.swipeRight}`]: {
        marginRight: swipeWidth,
    },
    "& > img": {
        display: "block",
        margin: 0,
    },
    // inside the button: the swipe pane cuts off what lies outside it
    "&.Mui-focusVisible": focusRing(theme, -2),
}));
const FullScreenToolbar = styled("div", {
    name: "CcImageBox",
    slot: "fullScreenToolbar",
})({
    position: "absolute",
    top: 0,
    left: 0,
    display: "flex",
});
const FullScreenRotateButtons = styled("div", {
    name: "CcImageBox",
    slot: "fullScreenRotateButtons",
})({
    display: "flex",
});
const RotateLeftButton = styled(IconButton, {
    name: "CcImageBox",
    slot: "rotateLeftBtn",
})(({ theme }) => ({
    padding: theme.spacing(1),
}));
const RotateRightButton = styled(IconButton, {
    name: "CcImageBox",
    slot: "rotateRightBtn",
})(({ theme }) => ({
    padding: theme.spacing(1),
}));
const FullScreenZoomButtons = styled("div", {
    name: "CcImageBox",
    slot: "fullScreenZoomButtons",
})({
    display: "flex",
});
const ZoomInButton = styled(IconButton, {
    name: "CcImageBox",
    slot: "zoomInBtn",
})(({ theme }) => ({
    padding: theme.spacing(1),
}));
const ZoomOutButton = styled(IconButton, {
    name: "CcImageBox",
    slot: "zoomOutBtn",
})(({ theme }) => ({
    padding: theme.spacing(1),
}));
const ResetZoomButton = styled(IconButton, {
    name: "CcImageBox",
    slot: "resetZoomBtn",
})(({ theme }) => ({
    padding: theme.spacing(1),
}));
const SwipeListener = styled("div", {
    name: "CcImageBox",
    slot: "swipeListener",
})({
    height: "100%",
    width: "100%",
    overflowX: "auto",
    overflowY: "hidden",
    scrollbarWidth: "none",
    msOverflowStyle: "none",
    "&::-webkit-scrollbar": {
        display: "none",
    },
});
const StyledImage = styled("img", { name: "CcImageBox", slot: "image" })(({ theme, ownerState: { swipeLeft, swipeRight, imageDots } }) => ({
    width: "100%",
    left: swipeWidth,
    marginLeft: swipeWidth,
    marginRight: swipeWidth,
    height: "100%",
    objectFit: "contain",
    borderRadius: theme.shape.borderRadius,
    ...(swipeLeft &&
        !swipeRight && {
        marginLeft: swipeWidth,
    }),
    ...(swipeRight &&
        !swipeLeft && {
        marginLeft: 0,
        marginRight: swipeWidth,
    }),
    ...(!swipeRight &&
        !swipeLeft && {
        marginLeft: 0,
        marginRight: 0,
    }),
    // the dots' row (imageDotsWrapper) is 16px high and 16px above the bottom, with 16px
    // between it and the image
    ...(imageDots && {
        height: "calc(100% - 48px)",
    }),
}));
const StyledDialog = styled(Dialog, {
    name: "CcImageBox",
    slot: "fullScreenDialog",
})({});
const FullScreenImageWrapper = styled("div", {
    name: "CcImageBox",
    slot: "fullScreenImageWrapper",
})({
    width: "100%",
    height: "100%",
    position: "relative",
});
/**
 * State class of the fullscreen zoom container: the image is zoomed in, so dragging pans it
 */
const zoomContainerClasses = {
    zoomed: "CcImageBox-zoomed",
};
const FullScreenZoomContainer = styled("div", {
    name: "CcImageBox",
    slot: "fullScreenZoomContainer",
})({
    width: "100%",
    height: "100%",
    [`&.${zoomContainerClasses.zoomed}`]: {
        cursor: "grab",
        "&:active": {
            cursor: "grabbing",
        },
    },
    "& img": {
        pointerEvents: "none",
        userSelect: "none",
    },
});
const ImageDotsWrapper = styled("div", {
    name: "CcImageBox",
    slot: "imageDotsWrapper",
})({
    // the width of the view: the dots that fit in it, or their counter, centred
    position: "absolute",
    bottom: 16,
    left: 0,
    right: 0,
    height: 16,
    // the swipe pane and the image below stay draggable beside the dots
    pointerEvents: "none",
    "& button": {
        pointerEvents: "auto",
    },
});
const StyledImageDots = styled(ImageDots, {
    name: "CcImageBox",
    slot: "imageDots",
})({
    justifyContent: "center",
});
/**
 * Swiping through the images on the swipe pane. At rest the pane is centred: scrolled past
 * the swipe room on the left while there is a previous image. A scroll to its left or right
 * edge shows the previous or next image, one per swipe: after a switch the pane ignores
 * scrolling until the swipe is over, and then it is centred again. A touch swipe is over
 * when the finger lifts, a wheel or trackpad swipe when no wheel or scroll event has come
 * for 200ms (a trackpad keeps sending wheel events while the pane rests at its edge), and
 * any other scroll (the arrow keys, a script) once the image has changed, or 200ms after
 * its last scroll event.
 */
const useScrollSwipe = (params) => {
    const { image, onPrevImage, onNextImage } = params;
    const containerRef = useRef(null);
    // the swipe going on has shown another image
    const scrolled = useRef(false);
    // a finger is on the pane
    const touching = useRef(false);
    // wheel events have come in the last 200ms
    const wheeling = useRef(false);
    // whether there is a previous image, as of the latest render: the debounced reset may
    // run after a render that changed it
    const hasPrevImage = useRef(!!onPrevImage);
    hasPrevImage.current = !!onPrevImage;
    const handleResetScroll = useCallback(() => {
        scrolled.current = false;
        containerRef.current?.scrollTo(hasPrevImage.current ? swipeWidth : 0, 0);
    }, []);
    // the scrolling has stopped: centre the pane, unless a finger still holds it
    const handleScrollEnd = useCallback(() => {
        wheeling.current = false;
        if (!touching.current)
            handleResetScroll();
    }, [handleResetScroll]);
    const [debouncedHandleScrollEnd] = useDebounce(handleScrollEnd, 200);
    const handleScroll = useCallback((evt) => {
        const x = evt.currentTarget.scrollLeft;
        const scrollTarget = onPrevImage ? swipeWidth * 2 : swipeWidth;
        if (!scrolled.current) {
            if (x <= 1 && onPrevImage) {
                onPrevImage();
                scrolled.current = true;
            }
            if (x >= scrollTarget - 1 && onNextImage) {
                onNextImage();
                scrolled.current = true;
            }
        }
        debouncedHandleScrollEnd();
    }, [debouncedHandleScrollEnd, onNextImage, onPrevImage]);
    const handleWheel = useCallback(() => {
        wheeling.current = true;
        debouncedHandleScrollEnd();
    }, [debouncedHandleScrollEnd]);
    const handleTouchStart = useCallback(() => {
        touching.current = true;
    }, []);
    const handleTouchEnd = useCallback((evt) => {
        touching.current = evt.touches.length > 0;
        if (!touching.current)
            handleResetScroll();
    }, [handleResetScroll]);
    // another image, or the swipe room changed: centre the pane, unless the touch or wheel
    // swipe that switched goes on (the pane is centred when it is over)
    useEffect(() => {
        if (scrolled.current && (touching.current || wheeling.current))
            return;
        handleResetScroll();
    }, [image, onPrevImage, onNextImage, handleResetScroll]);
    return {
        containerRef,
        handleScroll,
        handleWheel,
        handleTouchStart,
        handleTouchEnd,
    };
};
/**
 * An image with an optional full-screen preview (see onClick) and Previous and Next buttons
 * (see onPrevImage and onNextImage). A Previous or Next button that goes away while it has
 * the keyboard focus, as Next does at the last image and Previous at the first, hands the
 * focus to the other one; with neither left, to the button that opens the full-screen
 * preview, or in the full-screen preview to Close.
 */
const ImageBox = (inProps) => {
    const props = useThemeProps({ props: inProps, name: "CcImageBox" });
    const { t } = useCCTranslations();
    const { image, width, height, onClick, onFilesDropped, onNextImage, onPrevImage, disableBackground, disableRotation, fileName, imageDots, className, classes, } = props;
    const src = useObjectUrl(image);
    const openButtonRef = useRef(null);
    const closeButtonRef = useRef(null);
    // Previous (position 0) and Next (1) of the box and of the full-screen preview, each pair
    // handled as a list of two buttons: the one that goes away with the focus hands it to the
    // other one, and once neither is left to the open button or Close
    const getBoxNavButtonRef = useFileActionButtonFocus(openButtonRef);
    const getFullScreenNavButtonRef = useFileActionButtonFocus(closeButtonRef);
    const { handleDragOver, handleDrop, dragging } = useDropZone(onFilesDropped);
    const [dialogOpen, setDialogOpen] = useState(false);
    const openDialog = useCallback(() => {
        setDialogOpen(true);
    }, []);
    const closeDialog = useCallback(() => {
        setDialogOpen(false);
    }, []);
    const handlePrevImage = useCallback((evt) => {
        evt.stopPropagation();
        if (onPrevImage)
            onPrevImage();
    }, [onPrevImage]);
    const handleNextImage = useCallback((evt) => {
        evt.stopPropagation();
        if (onNextImage)
            onNextImage();
    }, [onNextImage]);
    const { containerRef: containerRefImage, handleScroll: handleScrollImage, handleWheel: handleWheelImage, handleTouchStart: handleTouchStartImage, handleTouchEnd: handleTouchEndImage, } = useScrollSwipe(props);
    const { containerRef: containerRefFS, handleScroll: handleScrollFS, handleWheel: handleWheelFS, handleTouchStart: handleTouchStartFS, handleTouchEnd: handleTouchEndFS, } = useScrollSwipe(props);
    const { imgRef: zoomImgRef, containerRef: zoomContainerRef, containerProps: zoomContainerProps, rotateLeft, rotateRight, zoomIn, zoomOut, resetZoom, zoomed, handleKeyDown: handleZoomKeyDown, } = useImageZoomPan(dialogOpen, src);
    const boxImage = (_jsx(Tooltip, { title: fileName ?? "", disableTouchListener: !fileName, disableHoverListener: !fileName, disableFocusListener: !fileName, children: _jsx(StyledImage, { src: src, alt: "", ownerState: {
                swipeLeft: !!onPrevImage,
                swipeRight: !!onNextImage,
                imageDots: false,
            }, className: classes?.image }) }));
    return (_jsxs(_Fragment, { children: [_jsxs(Root, { onClick: onClick === null ? undefined : (onClick ?? openDialog), onDragOver: handleDragOver, onDrop: handleDrop, style: { width, height }, ownerState: {
                    clickable: !!onClick,
                    dragging,
                    background: !disableBackground,
                }, className: combineClassNames([className, classes?.root]), children: [_jsx(SwipeListener, { className: classes?.swipeListener, onScroll: handleScrollImage, ref: containerRefImage, onWheel: handleWheelImage, onTouchStart: handleTouchStartImage, onTouchEnd: handleTouchEndImage, onTouchCancel: handleTouchEndImage, children: onClick === undefined ? (_jsx(OpenButton, { ref: openButtonRef, "aria-label": fileName
                                ? t("standalone.file-upload.multi-image.open-full-screen", {
                                    NAME: fileName,
                                })
                                : t("standalone.file-upload.multi-image.open-full-screen-unnamed"), className: combineClassNames([
                                onPrevImage && openButtonClasses.swipeLeft,
                                onNextImage && openButtonClasses.swipeRight,
                                classes?.openButton,
                            ]), children: boxImage })) : (boxImage) }), onPrevImage && (_jsx(PrevButton, { ref: getBoxNavButtonRef(0), onClick: handlePrevImage, className: classes?.prevBtn, size: "large", "aria-label": t("standalone.file-upload.multi-image.prev-image"), children: _jsx(PrevIcon, {}) })), onNextImage && (_jsx(NextButton, { ref: getBoxNavButtonRef(1), onClick: handleNextImage, className: classes?.nextBtn, size: "large", "aria-label": t("standalone.file-upload.multi-image.next-image"), children: _jsx(NextIcon, {}) }))] }), !onClick && (_jsx(StyledDialog, { open: dialogOpen, fullScreen: true, onClose: closeDialog, onKeyDown: handleZoomKeyDown, children: _jsx(DialogContent, { children: _jsxs(FullScreenImageWrapper, { className: classes?.fullScreenImageWrapper, children: [_jsx(SwipeListener, { className: classes?.swipeListener, onScroll: handleScrollFS, ref: containerRefFS, onWheel: handleWheelFS, onTouchStart: handleTouchStartFS, onTouchEnd: handleTouchEndFS, onTouchCancel: handleTouchEndFS, children: _jsx(FullScreenZoomContainer, { ref: zoomContainerRef, ...zoomContainerProps, className: combineClassNames([
                                        classes?.fullScreenZoomContainer,
                                        zoomed && zoomContainerClasses.zoomed,
                                    ]), children: _jsx(StyledImage, { ref: zoomImgRef, src: src, alt: "", draggable: false, ownerState: {
                                            swipeLeft: !!onPrevImage,
                                            swipeRight: !!onNextImage,
                                            // ImageDots shows nothing for fewer than two images
                                            imageDots: !!imageDots && imageDots.total > 1,
                                        }, className: classes?.image }) }) }), _jsx(RemoveButton, { ref: closeButtonRef, onClick: closeDialog, className: classes?.removeBtn, size: "large", "aria-label": t("standalone.file-upload.close"), children: _jsx(CloseIcon, {}) }), _jsxs(FullScreenToolbar, { className: classes?.fullScreenToolbar, children: [!disableRotation && (_jsxs(FullScreenRotateButtons, { className: classes?.fullScreenRotateButtons, children: [_jsx(RotateLeftButton, { onClick: rotateLeft, className: classes?.rotateLeftBtn, size: "large", "aria-label": t("standalone.file-upload.rotate-left"), children: _jsx(RotateLeftIcon, {}) }), _jsx(RotateRightButton, { onClick: rotateRight, className: classes?.rotateRightBtn, size: "large", "aria-label": t("standalone.file-upload.rotate-right"), children: _jsx(RotateRightIcon, {}) })] })), _jsxs(FullScreenZoomButtons, { className: classes?.fullScreenZoomButtons, children: [_jsx(ZoomInButton, { onClick: zoomIn, className: classes?.zoomInBtn, size: "large", "aria-label": t("standalone.file-upload.zoom-in"), children: _jsx(ZoomInIcon, {}) }), _jsx(ZoomOutButton, { onClick: zoomOut, className: classes?.zoomOutBtn, size: "large", "aria-label": t("standalone.file-upload.zoom-out"), children: _jsx(ZoomOutIcon, {}) }), _jsx(ResetZoomButton, { onClick: resetZoom, className: classes?.resetZoomBtn, size: "large", "aria-label": t("standalone.file-upload.reset-zoom"), children: _jsx(ResetZoomIcon, {}) })] })] }), onPrevImage && (_jsx(PrevButton, { ref: getFullScreenNavButtonRef(0), onClick: handlePrevImage, className: classes?.prevBtn, size: "large", "aria-label": t("standalone.file-upload.multi-image.prev-image"), children: _jsx(PrevIcon, {}) })), onNextImage && (_jsx(NextButton, { ref: getFullScreenNavButtonRef(1), onClick: handleNextImage, className: classes?.nextBtn, size: "large", "aria-label": t("standalone.file-upload.multi-image.next-image"), children: _jsx(NextIcon, {}) })), imageDots && (_jsx(ImageDotsWrapper, { className: classes?.imageDotsWrapper, children: _jsx(StyledImageDots, { ...imageDots, className: combineClassNames([
                                        classes?.imageDots,
                                        imageDots.className,
                                    ]) }) }))] }) }) }))] }));
};
export default React.memo(ImageBox);
