export interface OperatorAccount {
  operator_id: string;
  display_name: string;
  access_pin: string;
  is_active: boolean;
}

export const OPERATOR_ACCOUNTS: OperatorAccount[] = [
  { operator_id: 'operator_01', display_name: 'Operator 01', access_pin: '482915', is_active: true },
  { operator_id: 'operator_02', display_name: 'Operator 02', access_pin: '739204', is_active: true },
  { operator_id: 'operator_03', display_name: 'Operator 03', access_pin: '195847', is_active: true },
  { operator_id: 'operator_04', display_name: 'Operator 04', access_pin: '604382', is_active: true },
  { operator_id: 'operator_05', display_name: 'Operator 05', access_pin: '851479', is_active: true },
  { operator_id: 'operator_06', display_name: 'Operator 06', access_pin: '273961', is_active: true },
  { operator_id: 'operator_07', display_name: 'Operator 07', access_pin: '940518', is_active: true },
  { operator_id: 'operator_08', display_name: 'Operator 08', access_pin: '368152', is_active: true },
  { operator_id: 'operator_09', display_name: 'Operator 09', access_pin: '517639', is_active: true },
  { operator_id: 'operator_10', display_name: 'Operator 10', access_pin: '824703', is_active: true },
];
