import { override } from '@microsoft/decorators';
import {
    BaseApplicationCustomizer,
    PlaceholderContent,
    PlaceholderName
} from '@microsoft/sp-application-base';

export interface IAMAChatProperties {
    botUrl: string;
}

export default class AMAChatApplicationCustomizer
    extends BaseApplicationCustomizer<IAMAChatProperties> {

    private _bottomPlaceholder: PlaceholderContent | undefined;

    @override
    public onInit(): Promise<void> {
        this.context.placeholderProvider.changedEvent.add(this, this._renderPlaceholder);
        return Promise.resolve();
    }

    private _renderPlaceholder(): void {
        if (!this._bottomPlaceholder) {
            this._bottomPlaceholder = this.context.placeholderProvider
                .tryCreateContent(PlaceholderName.Bottom, { onDispose: this._onDispose });

            if (!this._bottomPlaceholder) return;

            const botUrl = this.properties.botUrl || '';

            this._bottomPlaceholder.domElement.innerHTML = `
                <div id="ama-chat-container">
                    <style>
                        #ama-fab {
                            position: fixed;
                            bottom: 24px;
                            right: 24px;
                            width: 56px;
                            height: 56px;
                            border-radius: 50%;
                            background: linear-gradient(135deg, #1b5e20, #2e7d32);
                            color: #fff;
                            border: none;
                            cursor: pointer;
                            box-shadow: 0 4px 16px rgba(46,125,50,0.4);
                            font-size: 24px;
                            font-weight: 700;
                            display: flex;
                            align-items: center;
                            justify-content: center;
                            z-index: 10000;
                            transition: transform 0.2s, box-shadow 0.2s;
                        }
                        #ama-fab:hover {
                            transform: scale(1.1);
                            box-shadow: 0 6px 24px rgba(46,125,50,0.5);
                        }
                        #ama-panel {
                            display: none;
                            position: fixed;
                            bottom: 90px;
                            right: 24px;
                            width: 400px;
                            height: 560px;
                            border-radius: 12px;
                            overflow: hidden;
                            box-shadow: 0 8px 32px rgba(0,0,0,0.2);
                            z-index: 10000;
                            background: #fff;
                        }
                        #ama-panel.open { display: block; }
                        #ama-panel-header {
                            background: linear-gradient(135deg, #1b5e20, #2e7d32);
                            color: #fff;
                            padding: 14px 18px;
                            display: flex;
                            justify-content: space-between;
                            align-items: center;
                        }
                        #ama-panel-header h3 { margin: 0; font-size: 15px; font-weight: 700; }
                        #ama-panel-header span { font-size: 11px; color: #a5d6a7; }
                        #ama-close {
                            background: none; border: none; color: #fff;
                            font-size: 20px; cursor: pointer; padding: 0;
                        }
                        #ama-iframe {
                            width: 100%;
                            height: calc(100% - 52px);
                            border: none;
                        }
                    </style>

                    <button id="ama-fab" title="Ask AMA Bot">&#x2B21;</button>

                    <div id="ama-panel">
                        <div id="ama-panel-header">
                            <div>
                                <h3>AMA Bot</h3>
                                <span>AI Assistant</span>
                            </div>
                            <button id="ama-close">&times;</button>
                        </div>
                        <iframe id="ama-iframe"
                            src="${botUrl}/webchat"
                            title="AMA Bot Chat">
                        </iframe>
                    </div>
                </div>
            `;

            const fab = this._bottomPlaceholder.domElement.querySelector('#ama-fab');
            const panel = this._bottomPlaceholder.domElement.querySelector('#ama-panel');
            const closeBtn = this._bottomPlaceholder.domElement.querySelector('#ama-close');

            if (fab && panel) {
                fab.addEventListener('click', () => panel.classList.toggle('open'));
            }
            if (closeBtn && panel) {
                closeBtn.addEventListener('click', () => panel.classList.remove('open'));
            }
        }
    }

    private _onDispose(): void {
        // cleanup
    }
}
