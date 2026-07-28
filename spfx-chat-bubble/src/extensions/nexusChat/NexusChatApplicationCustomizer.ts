import { Log } from '@microsoft/sp-core-library';
import {
  BaseApplicationCustomizer,
  PlaceholderContent,
  PlaceholderName
} from '@microsoft/sp-application-base';

import * as strings from 'NexusChatStrings';
import styles from './NexusChatApplicationCustomizer.module.scss';

const LOG_SOURCE: string = 'AMAChatApplicationCustomizer';

export interface INexusChatApplicationCustomizerProperties {
  botAppUrl: string;
}

export default class NexusChatApplicationCustomizer
  extends BaseApplicationCustomizer<INexusChatApplicationCustomizerProperties> {

  private _bottomPlaceholder: PlaceholderContent | undefined;
  private _chatPanel: HTMLElement | undefined;
  private _webChatInitialized: boolean = false;
  private _isPanelOpen: boolean = false;

  public onInit(): Promise<void> {
    Log.info(LOG_SOURCE, `Initialized ${strings.Title}`);

    this.context.placeholderProvider.changedEvent.add(this, this._renderPlaceholders);

    return Promise.resolve();
  }

  private _renderPlaceholders(): void {
    if (!this._bottomPlaceholder) {
      this._bottomPlaceholder = this.context.placeholderProvider.tryCreateContent(
        PlaceholderName.Bottom,
        { onDispose: this._onDispose.bind(this) }
      );

      if (!this._bottomPlaceholder) {
        Log.error(LOG_SOURCE, new Error('Could not find Bottom placeholder.'));
        return;
      }

      this._renderChatBubble();
    }
  }

  private _renderChatBubble(): void {
    if (!this._bottomPlaceholder) {
      return;
    }

    const container: HTMLDivElement = document.createElement('div');
    container.className = styles.nexusChatContainer;

    const fab: HTMLButtonElement = document.createElement('button');
    fab.className = `${styles.fab} ${styles.fabPulse}`;
    fab.title = 'Ask AMA Bot';
    fab.setAttribute('aria-label', 'Open AMA Bot chat');

    const fabIcon: HTMLSpanElement = document.createElement('span');
    fabIcon.className = styles.fabIcon;
    fabIcon.innerHTML = '&#x2B21;';
    fab.appendChild(fabIcon);

    const panel: HTMLDivElement = document.createElement('div');
    panel.className = styles.panel;
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'AMA Bot Chat');
    this._chatPanel = panel;

    const header: HTMLDivElement = document.createElement('div');
    header.className = styles.panelHeader;

    const headerInfo: HTMLDivElement = document.createElement('div');
    headerInfo.className = styles.headerInfo;

    const title: HTMLHeadingElement = document.createElement('h3');
    title.className = styles.headerTitle;
    title.textContent = 'AMA Bot';

    const subtitle: HTMLSpanElement = document.createElement('span');
    subtitle.className = styles.headerSubtitle;
    subtitle.textContent = 'AI Assistant';

    headerInfo.appendChild(title);
    headerInfo.appendChild(subtitle);

    const closeBtn: HTMLButtonElement = document.createElement('button');
    closeBtn.className = styles.closeButton;
    closeBtn.innerHTML = '&times;';
    closeBtn.title = 'Close chat';
    closeBtn.setAttribute('aria-label', 'Close AMA Bot chat');

    header.appendChild(headerInfo);
    header.appendChild(closeBtn);

    const chatContainer: HTMLDivElement = document.createElement('div');
    chatContainer.className = styles.chatContainer;
    chatContainer.id = 'ama-webchat-container';

    const loadingDiv: HTMLDivElement = document.createElement('div');
    loadingDiv.className = styles.chatLoading;
    loadingDiv.textContent = 'Loading AMA Bot...';
    chatContainer.appendChild(loadingDiv);

    panel.appendChild(header);
    panel.appendChild(chatContainer);

    container.appendChild(fab);
    container.appendChild(panel);

    this._bottomPlaceholder.domElement.appendChild(container);

    fab.addEventListener('click', () => {
      this._togglePanel(panel, fab);
    });

    closeBtn.addEventListener('click', () => {
      this._closePanel(panel, fab);
    });

    document.addEventListener('keydown', (e: KeyboardEvent) => {
      if (e.key === 'Escape' && this._isPanelOpen) {
        this._closePanel(panel, fab);
      }
    });
  }

  private _togglePanel(panel: HTMLElement, fab: HTMLElement): void {
    if (this._isPanelOpen) {
      this._closePanel(panel, fab);
    } else {
      this._openPanel(panel, fab);
    }
  }

  private _openPanel(panel: HTMLElement, fab: HTMLElement): void {
    this._isPanelOpen = true;
    panel.classList.add(styles.panelOpen);
    fab.classList.remove(styles.fabPulse);

    if (!this._webChatInitialized) {
      this._initializeWebChat();
    }
  }

  private _closePanel(panel: HTMLElement, fab: HTMLElement): void {
    this._isPanelOpen = false;
    panel.classList.remove(styles.panelOpen);
    fab.classList.add(styles.fabPulse);
  }

  private _initializeWebChat(): void {
    const botAppUrl: string = this.properties.botAppUrl || '';
    if (!botAppUrl) {
      Log.error(LOG_SOURCE, new Error('botAppUrl is not configured.'));
      return;
    }

    const chatContainer: HTMLElement | null = document.getElementById('ama-webchat-container');
    if (!chatContainer) {
      return;
    }

    chatContainer.innerHTML = '';

    const chatUrl: string = `${botAppUrl}/public/chat.html`;
    const iframe: HTMLIFrameElement = document.createElement('iframe');
    iframe.src = chatUrl;
    iframe.style.width = '100%';
    iframe.style.height = '100%';
    iframe.style.border = 'none';
    iframe.setAttribute('title', 'AMA Bot Chat');

    iframe.addEventListener('load', () => {
      this._fetchAndSendToken(botAppUrl, iframe);
    });

    chatContainer.appendChild(iframe);
    this._webChatInitialized = true;
    Log.info(LOG_SOURCE, 'WebChat iframe initialized.');
  }

  private _fetchAndSendToken(botAppUrl: string, iframe: HTMLIFrameElement): void {
    const tokenUrl: string = `${botAppUrl}/api/token`;

    fetch(tokenUrl, { method: 'POST' })
      .then(response => {
        if (!response.ok) {
          throw new Error(`Token fetch failed: ${response.status}`);
        }
        return response.json();
      })
      .then(data => {
        if (data.token && iframe.contentWindow) {
          iframe.contentWindow.postMessage(
            { type: 'ama-bot-token', token: data.token },
            new URL(botAppUrl).origin
          );
        }
      })
      .catch(error => {
        Log.error(LOG_SOURCE, new Error(`Failed to fetch chat token: ${error.message}`));
      });
  }

  private _onDispose(): void {
    Log.info(LOG_SOURCE, 'Disposed AMAChatApplicationCustomizer.');
    this._webChatInitialized = false;
    this._isPanelOpen = false;
  }
}
