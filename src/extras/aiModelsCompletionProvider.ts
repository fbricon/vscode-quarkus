import { CancellationToken, CompletionContext, CompletionItem, CompletionItemProvider, CompletionList, ExtensionContext, languages, Position, TextDocument } from "vscode";
import { CompletionParticipant, EMPTY_LIST } from "./completionParticipant";
import { OllamaCompletion } from "./ollamaCompletionParticipant";

export class AiModelsCompletionProvider implements CompletionItemProvider<CompletionItem> {

  private completionParticipants: CompletionParticipant[] = [];

  async provideCompletionItems(document: TextDocument, position: Position, token: CancellationToken, context: CompletionContext): Promise<CompletionList> {
      if (document.languageId !== 'quarkus-properties') {
          return EMPTY_LIST;
      }
      const line = document.lineAt(position);
      const lineText = line.text;
      const participants = this.completionParticipants.filter(p => p.applies(lineText, position));
      if (participants) {
          const promises = participants.map(participant =>
              participant.provideCompletionItems(document, position, token, context)
          );
          const participantCompletions = await Promise.all(promises);
          const items: CompletionItem[] = [];
          participantCompletions.forEach(c => {
              items.push(...c.items);
          });
          return new CompletionList(items, false);
      }
      return EMPTY_LIST;
  }

  public initialize(context: ExtensionContext) {
      this.completionParticipants = [
          new OllamaCompletion(),
      ];
      ['quarkus-properties'].forEach(languageId => {
          context.subscriptions.push(
              languages.registerCompletionItemProvider(languageId, this, "=")
          );
      });
  }

}

export default new AiModelsCompletionProvider();
