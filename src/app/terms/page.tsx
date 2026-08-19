import { LegalPage, Section } from "../legal/legal-page";

export const metadata = { title: "Terms | WAILTH" };

export default function TermsPage() {
  return (
    <LegalPage title="Terms of Use" updated="August 2026">
      <Section heading="What WAILTH is">
        <p>
          WAILTH reads financial account information you choose to connect and presents
          it back to you as net worth, spending and portfolio views, with an AI assistant
          that answers questions about your own figures.
        </p>
        <p>
          It is a personal-finance information tool. It is not a broker, not a bank, and
          not a registered investment adviser.
        </p>
      </Section>

      <Section heading="Not financial advice">
        <p>
          Nothing in the product is a recommendation to buy, sell or hold any security,
          fund or deposit. Tax figures are computed from the data available and general
          Indian tax provisions; they are informational and may not reflect your full
          circumstances. Verify anything material with a qualified professional before
          acting on it.
        </p>
      </Section>

      <Section heading="Accuracy">
        <p>
          Figures are derived from the account data your provider reports. Where a number
          cannot be derived from that data, the product says so rather than estimating.
          Market prices come from a third-party feed and may be delayed.
        </p>
      </Section>

      <Section heading="Your account">
        <p>
          You are responsible for keeping your login credentials secure. You may stop
          using the service and request deletion of your data at any time.
        </p>
      </Section>

      <Section heading="Contact">
        <p>Questions about these terms can be raised with the team directly.</p>
      </Section>
    </LegalPage>
  );
}
