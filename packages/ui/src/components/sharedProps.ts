import { StackProps } from "@chakra-ui/react"

export const PANEL_PROPS: StackProps = {
    boxShadow:
        "0px 4px 6px -1px rgba(0, 0, 0, 0.1), 0px 2px 4px -1px rgba(0, 0, 0, 0.06)",
    borderRadius: "8px",
    border: "1px solid rgba(255, 255, 255, 0.24)",
    spacing: "0",
    background: "gray.900",
    overflow: "hidden",
    w: "100%"
}

export const PANEL_TOP_PROPS: StackProps = {
    background: "gray.700",
    padding: "8px",
    borderBottom: "1px solid rgba(255, 255, 255, 0.24)"
}

export const PANEL_BODY_PROPS: StackProps = {
    padding: "16px",
    background: "gray.900",
    spacing: "0",
    width: "100%"
}