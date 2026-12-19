#pragma once

#include <cstddef>
#include <filesystem>
#include <string>
#include <utility>
#include <vector>

//------------------------------------------------------------------------
// Back and forward between the files a lister window showed through
// links (Alt+Left / Alt+Right, the mouse's back and forward buttons).
//
// The engine's own history is not used: every file is opened by the
// plugin (Navigator::Open), which also sets the view's host state for it
// (folder mappings, encoding, the processor), so going back means opening
// the file again. A file Total Commander opens (F3, the next file in quick
// view) starts a new history; a link followed from it adds to it. Moves
// inside one document (an anchor, a Markdown file rendered in place) are
// the page's own history (src/assets/history.js), asked first.
struct ViewPlace
{
	std::filesystem::path file;
	std::wstring fragment; // the link's #fragment it was opened at
	long scrollY = -1;     // where it was left; -1: not known
};

class ViewHistory
{
public:
	static constexpr std::size_t kMaxEntries = 50;

	void Start(const std::filesystem::path& file)
	{
		m_back.clear();
		m_forward.clear();
		m_current = ViewPlace{ file };
	}

	const ViewPlace& Current() const { return m_current; }

	// A link opened `next`. The current place is left showing `shown`
	// (empty: the file it was opened as) scrolled to `scrollY`.
	void Follow(ViewPlace next, const std::filesystem::path& shown, long scrollY)
	{
		if (!m_current.file.empty())
		{
			Leave(shown, scrollY);
			m_back.push_back(std::move(m_current));
			if (m_back.size() > kMaxEntries)
				m_back.erase(m_back.begin());
		}
		m_forward.clear();
		m_current = std::move(next);
	}

	// The place one step back (dir < 0) or forward, or nullptr.
	const ViewPlace* Peek(int dir) const
	{
		const auto& from = dir < 0 ? m_back : m_forward;
		return from.empty() ? nullptr : &from.back();
	}

	// After Peek(dir) was opened: it becomes the current place.
	void Step(int dir, const std::filesystem::path& shown, long scrollY)
	{
		auto& from = dir < 0 ? m_back : m_forward;
		auto& to = dir < 0 ? m_forward : m_back;
		if (from.empty())
			return;
		Leave(shown, scrollY);
		to.push_back(std::move(m_current));
		m_current = std::move(from.back());
		from.pop_back();
	}

	// Peek(dir) could not be opened (deleted since): forget it.
	void Drop(int dir)
	{
		auto& from = dir < 0 ? m_back : m_forward;
		if (!from.empty())
			from.pop_back();
	}

private:
	void Leave(const std::filesystem::path& shown, long scrollY)
	{
		if (!shown.empty() && shown != m_current.file)
		{
			m_current.file = shown;
			m_current.fragment.clear();
		}
		m_current.scrollY = scrollY;
	}

	ViewPlace m_current;
	std::vector<ViewPlace> m_back;
	std::vector<ViewPlace> m_forward;
};
