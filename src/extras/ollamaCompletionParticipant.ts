import { CancellationToken, CompletionContext, CompletionItemKind, CompletionList, Position, Range, TextDocument } from "vscode";
import { CompletionParticipant, EMPTY_LIST } from "./completionParticipant";
import { TextHelper } from "./textHelper";

const SEARCH_API = `http://localhost:11434`;
const UPDATE_PERIOD = 60 * 60 * 1000; // 1h

let MODELS: string[];
let lastUpdate = 0;

export class OllamaCompletion implements CompletionParticipant {

    applies(lineText: string, position: Position): boolean {
      const regex = /^quarkus\.langchain4j\.ollama\.chat-model\.model-id\s*=\s*(.*)/;
      return lineText.match(regex) && position.character > lineText.indexOf('=');
    }

    async provideCompletionItems(document: TextDocument, position: Position, token: CancellationToken, context: CompletionContext): Promise<CompletionList> {
        const apiUrl = getApiUrl(document);
        const line = document.lineAt(position);
        const lineText = line.text;
        if (!this.applies(lineText, position)) {
            return EMPTY_LIST;
        }
        if (!MODELS || itsBeenAWhile()) {
            MODELS = await searchModels(apiUrl);
            lastUpdate = 0;//new Date().getTime();
        }
        if (!MODELS.length) {
            return EMPTY_LIST;
        }

        const delimiterFunc = (c) => c === '=' ;
        //const start =  position.character;// TextHelper.findStartPosition(lineText, position, prefix, delimiterFunc) ;

        const start = TextHelper.findStartPosition(lineText, position, 'quarkus.langchain4j.ollama.chat-model.model-id=');
        const end = TextHelper.findEndPosition(lineText, position);
        const result = toCompletionList(new Range(start, end));
        return result;
    }
}

function getApiUrl(document: TextDocument): string {
    // Retrieve the value of the api url from the document's quarkus.langchain4j.ollama.base-url property
    const baseUrl = document.getText();
    const regex = /^quarkus\.langchain4j\.ollama\.base-url\s*=\s*(.*)/;
    const match = baseUrl.match(regex);
    if (match && match[1]) {
        return match[1].trim();
    }
    // By default, return the default url
    return SEARCH_API;
}

async function searchModels(url: string = SEARCH_API): Promise<string[]> {
    try {
        const api = `${url}/v1/models`;
        const response = await fetch(api);

        if (!response.ok) {
          console.log(`HTTP error! status: ${response.status}`)
          return [];
        }

        const modelsJson = await response.json() as any;

        if (Array.isArray(modelsJson?.data)) {
            console.log('Models served by Ollama:');
            const models = modelsJson.data.filter((model: {object: string}) => model.object === 'model').map((model: { id: string; }) => model.id.endsWith(':latest')? model.id.slice(0, -7) : model.id);
            models.sort();
            return models;
        } else {
            console.log('Unexpected response format:', modelsJson);
        }
    } catch (error) {
        console.error('Error fetching models:', error);
    }
    return [];
}

function toCompletionList(range: Range): CompletionList {
    const items = MODELS.map((v: string, index: number) => {
        return {
            label: v,
            kind: CompletionItemKind.Value,
            insertText: v,
            sortText: `${index}`.padStart(4, '0'),
            range
        };
    });
    return new CompletionList(items);
}

function itsBeenAWhile(): boolean {
    return (lastUpdate === 0 || (new Date().getTime() - lastUpdate) > UPDATE_PERIOD);
}
