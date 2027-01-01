import { Cover } from '../../shared/engraving'
import { useTileSight } from '../explore/tile-sight'
import { adLink } from './ad-link'
import './ads.css'
import type { AdCard, AdSlot } from './ads'

const isReady = () => true

export function AdTile({ id, ad: { sponsor, title, href, image } }: AdSlot<AdCard>) {
  const { ref } = useTileSight(isReady)

  return (
    <li ref={ref} data-tile={id} className="tile">
      <a {...adLink(href)} className="tile-slab">
        <span className="tile-face">
          <span className="ad-mark">廣告</span>{' '}
          {image ? (
            <>
              <img src={image} alt="" loading="lazy" className="tile-picture" />
              <span className="tile-plate">
                <strong>{title}</strong>
                <small>{sponsor}</small>
              </span>
            </>
          ) : (
            <span className="tile-scrap">
              <Cover kind="night" seed={title} />
              <strong>{title}</strong>
              <small>{sponsor}</small>
            </span>
          )}
        </span>
      </a>
    </li>
  )
}
