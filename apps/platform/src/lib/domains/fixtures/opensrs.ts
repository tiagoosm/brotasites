// OpenSRS answers in the XCP format of the official toolkit (github.com/OpenSRS/osrs-toolkit-php,
// opensrs/Ops.php), for the tests only. Field names the toolkit does not describe are marked
// "to verify" in registrar.ts.

const envelope = (block: string) =>
  `<?xml version='1.0' encoding='UTF-8' standalone='no' ?><!DOCTYPE OPS_envelope SYSTEM 'ops.dtd'>
<OPS_envelope>
 <header><version>0.9</version></header>
 <body>
  <data_block>
   <dt_assoc>
    <item key="protocol">XCP</item>
    <item key="object">DOMAIN</item>
    ${block}
   </dt_assoc>
  </data_block>
 </body>
</OPS_envelope>`;

export const lookupAvailable = envelope(`
    <item key="response_text">Domain available</item>
    <item key="action">REPLY</item>
    <item key="attributes"><dt_assoc><item key="status">available</item></dt_assoc></item>
    <item key="response_code">210</item>
    <item key="is_success">1</item>`);

export const lookupTaken = envelope(`
    <item key="response_text">Domain taken</item>
    <item key="action">REPLY</item>
    <item key="attributes"><dt_assoc><item key="status">taken</item></dt_assoc></item>
    <item key="response_code">211</item>
    <item key="is_success">1</item>`);

export const price = envelope(`
    <item key="action">REPLY</item>
    <item key="attributes"><dt_assoc><item key="price">8.50</item></dt_assoc></item>
    <item key="response_code">200</item>
    <item key="is_success">1</item>`);

export const registered = envelope(`
    <item key="response_text">Registration successful</item>
    <item key="action">REPLY</item>
    <item key="attributes"><dt_assoc>
      <item key="id">3735281</item>
      <item key="registration_text">Domain registration successfully completed</item>
    </dt_assoc></item>
    <item key="response_code">200</item>
    <item key="is_success">1</item>`);

export const forcedPending = envelope(`
    <item key="response_text">Registration successful</item>
    <item key="action">REPLY</item>
    <item key="attributes"><dt_assoc>
      <item key="id">3735282</item>
      <item key="forced_pending">3735282</item>
    </dt_assoc></item>
    <item key="response_code">200</item>
    <item key="is_success">1</item>`);

export const refused = envelope(`
    <item key="response_text">Invalid domain syntax</item>
    <item key="action">REPLY</item>
    <item key="response_code">465</item>
    <item key="is_success">0</item>`);

export const orderCompleted = envelope(`
    <item key="action">REPLY</item>
    <item key="attributes"><dt_assoc><item key="field_hash"><dt_assoc>
      <item key="status">completed</item>
      <item key="domain">padariadoze.com.br</item>
    </dt_assoc></item></dt_assoc></item>
    <item key="response_code">200</item>
    <item key="is_success">1</item>`);

export const ordersByDomain = envelope(`
    <item key="action">REPLY</item>
    <item key="attributes"><dt_assoc><item key="orders"><dt_array>
      <item key="0"><dt_assoc><item key="id">3735281</item><item key="status">pending</item></dt_assoc></item>
    </dt_array></item></dt_assoc></item>
    <item key="response_code">200</item>
    <item key="is_success">1</item>`);
