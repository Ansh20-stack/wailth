import { LegalPage, Section } from "../legal/legal-page";

export const metadata = { title: "Privacy Policy | WAILTH" };

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy" updated="August 2026">
      <Section heading="What we collect">
        <p>
          Your name and email address, a hashed password if you sign up with one, and the
          financial account data you explicitly connect: account balances and transaction
          history, read-only.
        </p>
        <p>
          If you use the AI assistant, we store your questions, its answers, and a short
          set of durable facts it derives about your situation so that later conversations
          have context.
        </p>
      </Section>

      <Section heading="How account data is accessed">
        <p>
          Account data is read through a consent-based Account Aggregator connection. The
          connection is read-only — the product cannot move money, place trades or change
          anything at your institution. You can withdraw consent at any time, which stops
          further access.
        </p>
      </Section>

      <Section heading="Third parties we send data to">
        <p>
          Answering a question sends the relevant parts of your financial context to a
          model provider for inference, and may send a search query to a web-search
          provider for current rates or news. Market prices are fetched from a public
          market-data feed. Transactional email is sent through an email provider.
        </p>
        <p>
          We do not sell your data, and we do not use it for advertising.
        </p>
      </Section>

      <Section heading="Retention and deletion">
        <p>
          Your data is retained while your account is active. On deletion, your profile,
          conversations and stored account data are removed.
        </p>
      </Section>

      <Section heading="Security">
        <p>
          Passwords are stored hashed, never in plain text. Data is held in a managed
          Postgres database and transmitted over encrypted connections.
        </p>
      </Section>
    </LegalPage>
  );
}
