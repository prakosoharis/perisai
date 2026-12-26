import { brand } from '@perisai/config';
import { LoginScreen } from '@perisai/ui';

export default function Login() {
  return <LoginScreen subtitle="Book a trained driver or security officer." footer={brand.licenceText} />;
}
