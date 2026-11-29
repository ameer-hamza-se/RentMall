export function BrandLogo({ alt = 'RentMall', className = '' }) {
  return <img className={`brand-logo ${className}`.trim()} src="/images/rentmall-wordmark.webp" width="660" height="128" alt={alt} />;
}
