import type { AgentExperimentImage, AgentExperimentModelCredit } from '../data/agentExperiments.ts';

export type DisplayModelCredit = { purpose?: string; models: string[]; via?: string };

/** 같은 모델의 역할을 합쳐 표시하되 원본 제작 정보와 경유 도구는 보존한다. */
export function mergeModelCredits(credits: AgentExperimentModelCredit[] = []): DisplayModelCredit[] {
  const entries = new Map<string, { model: string; purposes: Set<string>; via?: string }>();
  for (const credit of credits) {
    for (const model of credit.models) {
      const key = JSON.stringify([model, credit.via]);
      const entry = entries.get(key) ?? { model, purposes: new Set<string>(), via: credit.via };
      if (credit.purpose) entry.purposes.add(credit.purpose);
      entries.set(key, entry);
    }
  }
  return [...entries.values()].map(({ model, purposes, via }) => ({
    purpose: purposes.size ? [...purposes].join(' · ') : undefined,
    models: [model],
    via,
  }));
}

/** 사진별 헤더와 완전히 같은 작품명·모델 캡션만 생략한다. */
export function imageWithoutRepeatedCaption(image: AgentExperimentImage, credits: AgentExperimentModelCredit[] = []) {
  const credit = credits.find((entry) => entry.purpose === image.modelCreditPurpose);
  const repeatsHeader = image.title && credit
    && image.caption === `${image.title} · ${credit.models.join(' · ')}`;
  return repeatsHeader ? { ...image, caption: undefined } : image;
}

/** 선택 버튼의 제목에 이미 표기된 단일 제작 모델은 다시 표시하지 않는다. */
export function creditsWithoutTitleRepeat(title: string, credits: AgentExperimentModelCredit[] = []) {
  return credits.filter((credit) => credit.purpose || credit.via
    || !title.endsWith(` · ${credit.models.join(' · ')}`));
}

/** 사이트 클릭을 HTML 작품에 알려 작품 안의 열린 패널을 닫게 하는 메시지다. */
export const HTML_PREVIEW_DISMISS_PANELS_MESSAGE = { type: 'ssw:html-preview:dismiss-panels' } as const;
/** 불러온 HTML 작품에 지금 높이를 다시 재 달라고 하는 메시지다. */
export const HTML_PREVIEW_MEASURE_MESSAGE = { type: 'ssw:html-preview:measure' } as const;
/** HTML 작품이 자기 높이를 알릴 때 쓰는 메시지 종류다. */
export const HTML_PREVIEW_SIZE_MESSAGE_TYPE = 'ssw:html-preview:size';

/**
 * HTML 작품이 보낸 높이 메시지를 iframe 높이로 바꾼다. sandbox의 불투명 출처('null')와
 * 현재 프레임에서 온 크기 정보만 받고, 그 밖의 메시지는 null이다. iframe의 위아래 1px
 * 테두리까지 더해 내부 스크롤바를 막고, 240~2200px 안으로 묶는다.
 */
export function htmlPreviewHeightFromMessage(
  event: Pick<MessageEvent, 'source' | 'origin' | 'data'>,
  frameWindow: Window | null | undefined,
): number | null {
  if (event.source !== frameWindow || event.origin !== 'null') return null;
  const data = event.data;
  if (!data || data.type !== HTML_PREVIEW_SIZE_MESSAGE_TYPE || typeof data.height !== 'number' || !Number.isFinite(data.height)) return null;
  return Math.min(2200, Math.max(240, Math.ceil(data.height) + 2));
}

/** 한 작품 안에서 영상 하나를 재생하면 같은 작품의 다른 영상은 멈춘다. */
export function pauseOtherArticleVideos(currentVideo: Pick<HTMLVideoElement, 'closest'>): void {
  currentVideo.closest('article')?.querySelectorAll('video').forEach((otherVideo) => {
    if (otherVideo !== currentVideo) otherVideo.pause();
  });
}
