const EDGE = "ring-1 ring-ui-border ring-inset";
const RIM = `${EDGE} shadow-raised`;
const PRESSABLE =
  "cursor-pointer text-ui-foreground-muted hover:text-ui-foreground";

export const PANE = `pane ${EDGE} shadow-floating`;

export const FLOAT_CONTROL = `${PANE} hover:bg-(--pane-hover) ${PRESSABLE}`;

export const PLATE = `plate ${RIM}`;

export const CONTROL = `${PLATE} hover:bg-(--plate-hover) ${PRESSABLE}`;

export const CHOSEN = `${RIM} cursor-pointer bg-ui-primary/95 text-ui-primary-foreground hover:bg-ui-primary-hover/95`;

export const WELL = `bg-ui-control ${EDGE}`;

export const WELL_HOVER =
  "hover:bg-ui-control-hover active:bg-ui-control-active";

export const WELL_CONTROL = `${WELL} ${WELL_HOVER} ${PRESSABLE}`;

export const WELL_CHOSEN =
  "data-[active=true]:bg-ui-primary data-[active=true]:text-ui-primary-foreground data-[active=true]:hover:bg-ui-primary-hover data-[active=true]:hover:text-ui-primary-foreground";

export const SCRIM = "bg-ui-background/45";
