import * as vscode from "vscode";

export async function openWebview(context: vscode.ExtensionContext, url: string) {
    const tryCmd = (async (cmd: string) => {
        try {
            await vscode.commands.executeCommand(cmd, url);
            return true;
        } catch {
            return false;
        }
    });

    if (await tryCmd("simpleBrowser.open") || await tryCmd("simpleBrowser.show") || await tryCmd("simpleBrowser.openUrl")) {
        return;
    }
}

export class DLP implements vscode.DocumentLinkProvider {
    provideDocumentLinks(document: vscode.TextDocument): vscode.DocumentLink[] {
        const links: vscode.DocumentLink[] = [];
        const regex = /https:\/\/docs\.astral\.sh\/ruff\/rules\/[^\s)]*/g;

        for (let i = 0; i < document.lineCount; i++) {
            const line = document.lineAt(i);
            const matches = [...line.text.matchAll(regex)];

            for (const match of matches) {
                const start = match.index!;
                const link = new vscode.DocumentLink(new vscode.Range(new vscode.Position(i, start), new vscode.Position(i, start + match[0].length)));
                link.target = vscode.Uri.parse(`command:ruffbrowser.openLink?${encodeURIComponent(JSON.stringify([match[0]]))}`);
                links.push(link);
            }
        }

        return links;
    }
}

export class CAP implements vscode.CodeActionProvider {
    public static readonly providedCodeActionKinds = [vscode.CodeActionKind.QuickFix];
    private static readonly ruffRuleDocsRegex = /^https:\/\/docs\.astral\.sh\/ruff\/rules\//;

    provideCodeActions(document: vscode.TextDocument, range: vscode.Range | vscode.Selection): vscode.CodeAction[] | undefined {
        const actions: vscode.CodeAction[] = [];
        const seenTargets = new Set<string>();
        const diagnostics = vscode.languages.getDiagnostics(document.uri);

        for (const diag of diagnostics) {
            if (!diag.range.intersection(range)) {
                continue;
            }

            const code = diag.code as any;
            const codeValue = typeof code === "object" && code !== null ? code.value : code;
            const target: vscode.Uri | undefined = code && typeof code === "object" ? code.target : undefined;

            if (target && CAP.ruffRuleDocsRegex.test(target.toString())) {
                const targetKey = target.toString();
                if (seenTargets.has(targetKey)) continue;

                seenTargets.add(targetKey);
                const title = codeValue ? `Open docs for rule "${codeValue}" in browser` : "Open rule docs in browser";
                const action = new vscode.CodeAction(title, vscode.CodeActionKind.QuickFix);
                action.command = {
                    title,
                    command: "ruffbrowser.openLink",
                    arguments: [targetKey]
                };
                actions.push(action);
            }
        }

        return actions.length ? actions : undefined;
    }
}

export function activate(context: vscode.ExtensionContext) {
    const provider = new DLP();

    context.subscriptions.push(vscode.languages.registerDocumentLinkProvider(
        { scheme: "file" }, provider
    ));

    context.subscriptions.push(vscode.languages.registerCodeActionsProvider({ scheme: "file" }, new CAP(), {
        providedCodeActionKinds: CAP.providedCodeActionKinds
    }));

    context.subscriptions.push(vscode.commands.registerCommand("ruffbrowser.openLink", (arg: any) => {
        const url = Array.isArray(arg) ? arg[0] : arg;
        openWebview(context, url);
    }));
}

export function deactivate() {}
