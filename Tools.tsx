import { useMemo } from 'react'
import { ChevronDown, Copy, FolderOpen, FolderTree, ArrowRight } from 'lucide-react'
import { useApp } from '../state'
import { category, extension, groupSizes, join, nameOf, parentOf } from '../files'
import { Empty, Notice, FolderSummary } from '../components/common'
import { Incremental, Reveal } from './Explorer'

export function Duplicates() {
  const { t, result, fmt } = useApp()
  const groups = useMemo(() => groupSizes(result?.items ?? []), [result])
  return (
    <>
      <p className="intro">{t('duplicatesIntro')}</p>
      <Notice>{t('dupNotice')}</Notice>
      <FolderSummary />
      {!result ? (
        <Empty icon={Copy} title="duplicatesStart" body="duplicatesBody" scan />
      ) : groups.length ? (
        <>
          <div className="sectionHeading">
            <h2>{t('candidates')}</h2>
            <span>{fmt.num(groups.length)}</span>
          </div>
          <div className="panel groupList">
            <Incremental
              items={groups}
              render={([size, list]) => (
                <details key={size}>
                  <summary>
                    <Copy />
                    <b>
                      {fmt.num(size)} {t('b')}
                    </b>
                    <small>
                      {t('files')} {fmt.num(list.length)}
                    </small>
                    <ChevronDown />
                  </summary>
                  <Incremental
                    items={list}
                    render={(file) => (
                      <div className="groupRow" key={file.path}>
                        <div className="min-w-0" title={file.path}>
                          <b className="truncate">{nameOf(file.path)}</b>
                          <small className="truncate">{parentOf(file.path)}</small>
                        </div>
                        <time>{fmt.stamp(file.modified)}</time>
                        <Reveal path={file.path} />
                      </div>
                    )}
                  />
                </details>
              )}
            />
          </div>
        </>
      ) : (
        <Empty icon={Copy} title="noGroups" body="adjust" scan />
      )}
    </>
  )
}

export function Organizer() {
  const { t, result, destination, setDestination, choose, grouping, setGrouping, fmt } = useApp()
  const files = useMemo(
    () => result?.items.filter((i) => i.kind === 'file' && parentOf(i.path) === result.root) ?? [],
    [result],
  )
  return (
    <>
      <p className="intro">{t('organizerIntro')}</p>
      <FolderSummary />
      <div className="organizeControls panel">
        <div className="optionLine">
          <span>{t('by')}</span>
          <div className="segments">
            {(['category', 'extension'] as const).map((key) => (
              <button key={key} aria-pressed={grouping === key} onClick={() => setGrouping(key)}>
                {t(key)}
              </button>
            ))}
          </div>
        </div>
        <div className="optionLine">
          <span>{t('destination')}</span>
          <button
            className="pathBtn"
            onClick={async () => {
              const path = await choose()
              if (path) setDestination(path)
            }}
          >
            <FolderOpen />
            <span className="truncate" title={destination ?? result?.root}>
              {destination ?? t(result ? 'sameFolder' : 'chooseDest')}
            </span>
          </button>
        </div>
      </div>
      {!result ? (
        <Empty icon={FolderTree} title="organizerStart" body="organizerBody" scan />
      ) : !files.length ? (
        <Empty icon={FolderTree} title="noTopLevel" body="organizerBody" scan />
      ) : (
        <>
          <Notice>{t('previewNotice')}</Notice>
          <div className="sectionHeading">
            <h2>{t('preview')}</h2>
            <span>{fmt.num(files.length)}</span>
          </div>
          <div className="panel moveList">
            <Incremental
              items={files}
              render={(file) => {
                const ext = extension(file.path)
                const folder =
                  grouping === 'category' ? t(category(file.path)) : ext.toUpperCase() || t('other')
                const target = join(join(destination ?? result.root, folder), nameOf(file.path))
                return (
                  <div className="proposal" key={file.path}>
                    <b>{nameOf(file.path)}</b>
                    <small>{t(category(file.path))}</small>
                    <div>{file.path}</div>
                    <ArrowRight />
                    <div>{target}</div>
                  </div>
                )
              }}
            />
          </div>
        </>
      )}
    </>
  )
}
