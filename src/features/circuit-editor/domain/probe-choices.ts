import type { Circuit, PinKey, Project } from "~/features/projects";
import { m } from "~/i18n/paraglide/messages";
import type { InstanceId } from "~/shared/ids";

import { structureOf } from "./structure";

export interface PinTarget {
  readonly instanceId: InstanceId;
  readonly pin: PinKey;
}

export interface PinChoice {
  readonly key: string;
  readonly label: string;
  readonly target: PinTarget;
}

export const pinTargetKey = ({ instanceId, pin }: PinTarget): string =>
  `${instanceId}/${String(pin)}`;

export const pinChoices = (project: Project, circuit: Circuit): readonly PinChoice[] =>
  structureOf({ project, circuit }).parts.flatMap((part) =>
    part.pins
      .filter((pin) => pin.ref.bit === undefined)
      .map((pin) => {
        const target = { instanceId: pin.ref.instanceId, pin: pin.ref.pin };
        return {
          key: pinTargetKey(target),
          label: m.canvas_wire_end({ pin: pin.name, chip: part.label }),
          target,
        };
      }),
  );
