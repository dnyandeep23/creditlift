export interface CreditBureauProvider {
  fetchAuthorizedReport(consentReference: string): Promise<unknown>;
}
export class UnconfiguredBureauProvider implements CreditBureauProvider {
  async fetchAuthorizedReport(): Promise<never> {
    throw new Error(
      "No authorized bureau adapter is configured. Use manual entry or a supported PDF.",
    );
  }
}
