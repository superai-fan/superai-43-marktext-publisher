export type PlatformThemeId = 'wechat' | 'zhihu' | 'juejin' | 'magazine';

export type ViewMode = 'split' | 'focus' | 'preview';

export type PreviewDevice = 'desktop' | 'mobile';

export interface ArticleMetadata {
  title: string;
  author: string;
  summary: string;
  tags: string;
  date: string;
}

export interface ArticleDocument {
  id: string;
  metadata: ArticleMetadata;
  body: string;
  updatedAt: string;
}

export interface TocItem {
  id: string;
  level: number;
  text: string;
  lineIndex: number;
}

export interface FootnoteItem {
  index: number;
  label: string;
  url: string;
}

export interface ArticleStats {
  totalWords: number;
  cjkChars: number;
  latinWords: number;
  paragraphCount: number;
  headingCount: number;
  codeBlockCount: number;
  externalLinkCount: number;
  readingTimeMinutes: number;
  suggestions: string[];
}

export interface AppSettings {
  localServiceUrl: string;
  cloudServiceUrl: string;
  modelApiKey: string;
  wechatToken: string;
  zhihuToken: string;
}

export const DEFAULT_SETTINGS: AppSettings = {
  localServiceUrl: '',
  cloudServiceUrl: '',
  modelApiKey: '',
  wechatToken: '',
  zhihuToken: '',
};

export interface PlatformThemeMeta {
  id: PlatformThemeId;
  name: string;
  shortName: string;
  description: string;
}

export const PLATFORM_THEMES: PlatformThemeMeta[] = [
  {
    id: 'wechat',
    name: '微信公众号',
    shortName: '公众号',
    description: '高兼容全内联样式，支持外链自动转文末脚注，可直接粘贴发布',
  },
  {
    id: 'zhihu',
    name: '知乎专栏',
    shortName: '知乎',
    description: '清爽长文阅读排版，突出论点层次与清晰段落留白',
  },
  {
    id: 'juejin',
    name: '掘金技术文',
    shortName: '掘金',
    description: '适合技术分享与实践复盘，强调章节分割与代码可读性',
  },
  {
    id: 'magazine',
    name: '极简杂志',
    shortName: '杂志',
    description: '黑白社论风长文版式，适合深度观察与专栏通讯',
  },
];
