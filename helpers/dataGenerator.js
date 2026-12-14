export function generateUniqueUser(suffix, template) {
  const emailPrefix = template.email.split('@')[0];

  return {
    name: `Usuario Teste ${suffix}`,
    email: `${emailPrefix}_${suffix}@teste.local`,
    password: template.password,
  };
}